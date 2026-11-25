using System.ComponentModel.DataAnnotations;
using ApiIntro.DTOs.Employee;

namespace ApiIntro.DTOs.Department;

public class DepartmentCreateDto
{
    [Required]
    [MaxLength(100)]
    public string Name { get; set; } = string.Empty;

    [MaxLength(500)]
    public string? Description { get; set; }

    [Required]
    [MaxLength(150)]
    public string Location { get; set; } = string.Empty;

    [Range(1, 10000)]
    public int EmployeeLimit { get; set; } = 10;

    public IFormFile? ImageFile { get; set; }
}

public class DepartmentUpdateDto
{
    [Required]
    [MaxLength(100)]
    public string Name { get; set; } = string.Empty;

    [MaxLength(500)]
    public string? Description { get; set; }

    [Required]
    [MaxLength(150)]
    public string Location { get; set; } = string.Empty;

    [Range(1, 10000)]
    public int EmployeeLimit { get; set; } = 10;

    public IFormFile? ImageFile { get; set; }
}

public class DepartmentResponseDto
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string Location { get; set; } = string.Empty;
    public string? ImageUrl { get; set; }
    public int EmployeeLimit { get; set; }
    public DateTime CreatedAt { get; set; }
}

public class DepartmentDetailDto
{
    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string Location { get; set; } = string.Empty;
    public string? ImageUrl { get; set; }
    public int EmployeeLimit { get; set; }
    public DateTime CreatedAt { get; set; }

    public List<EmployeeResponseDto> Employees { get; set; } = new();
}

public class DepartmentStatisticsDto
{
    public int DepartmentId { get; set; }
    public string DepartmentName { get; set; } = string.Empty;
    public int EmployeeLimit { get; set; }
    public int TotalEmployees { get; set; }
    public string? LatestEmployeeName { get; set; }
    public DateTime? LatestEmployeeAddedAt { get; set; }
    public double AverageAge { get; set; }
    public DateTime CreatedAt { get; set; }
}