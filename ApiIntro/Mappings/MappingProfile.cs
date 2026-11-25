using AutoMapper;
using ApiIntro.DTOs.Department;
using ApiIntro.DTOs.Employee;
using ApiIntro.Entities;

namespace ApiIntro.Mappings;

public class MappingProfile : Profile
{
    public MappingProfile()
    {
        // Department mappings
        CreateMap<Department, DepartmentResponseDto>();
        CreateMap<Department, DepartmentDetailDto>();
        CreateMap<DepartmentCreateDto, Department>()
            .ForMember(dest => dest.ImageUrl, opt => opt.Ignore());
        CreateMap<DepartmentUpdateDto, Department>()
            .ForMember(dest => dest.ImageUrl, opt => opt.Ignore());

        // Employee mappings
        CreateMap<Employee, EmployeeResponseDto>();
        CreateMap<Employee, EmployeeDetailDto>();
        CreateMap<EmployeeCreateDto, Employee>();
        CreateMap<EmployeeUpdateDto, Employee>();
    }
}